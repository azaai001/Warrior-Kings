// British soldiers and the second-wave cannon.

#include "WarriorKings/WarriorKingsInvader.h"

#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "WarriorKings/WarriorKingsAsoro.h"
#include "WarriorKings/WarriorKingsWorldSubsystem.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsInvader)

AWarriorKingsInvader::AWarriorKingsInvader()
{
	PrimaryActorTick.bCanEverTick = true;

	BodyMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BodyMesh"));
	SetRootComponent(BodyMesh);
	BodyMesh->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
	BodyMesh->SetCollisionResponseToAllChannels(ECR_Overlap);

	HeadMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("HeadMesh"));
	HeadMesh->SetupAttachment(BodyMesh);
	HeadMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);

	WeaponMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("WeaponMesh"));
	WeaponMesh->SetupAttachment(BodyMesh);
	WeaponMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);

	Tags.Add(TEXT("WarriorKingsInvader"));
}

void AWarriorKingsInvader::Configure(AWarriorKingsAsoro* InTarget, int32 InWave, bool bInCannon)
{
	Target = InTarget;
	Wave = InWave;
	bCannon = bInCannon;
	bConfigured = true;

	if (bCannon)
	{
		Health = 120.0f;
		MoveSpeed = 0.0f;
		ShotDamage = 28.0f;
		HitChance = 0.8f;
		PreferredRange = 4000.0f;
		FireCooldown = 2.5f;
	}
	else if (Wave <= 1)
	{
		Health = 35.0f;
		MoveSpeed = 160.0f;
		ShotDamage = 6.0f;
		HitChance = 0.32f;
		PreferredRange = 1500.0f;
		FireCooldown = 1.4f;
	}
	else
	{
		Health = 80.0f;
		MoveSpeed = 260.0f;
		ShotDamage = 12.0f;
		HitChance = 0.72f;
		PreferredRange = 1700.0f;
		FireCooldown = 0.6f;
	}

	BuildPlaceholderBody();
}

void AWarriorKingsInvader::ReceiveBladeHit(float Damage)
{
	if (IsDefeated() || Damage <= 0.0f)
	{
		return;
	}

	Health -= Damage;
	if (IsDefeated())
	{
		Health = 0.0f;
		SetActorHiddenInGame(true);
		SetActorEnableCollision(false);
		SetActorTickEnabled(false);
		if (UWarriorKingsWorldSubsystem* Slice = GetSlice())
		{
			Slice->NotifyInvaderDefeated(this);
		}
	}
}

void AWarriorKingsInvader::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (!bConfigured || IsDefeated() || Target == nullptr || Target->IsDefeated())
	{
		return;
	}

	FireCooldown = FMath::Max(0.0f, FireCooldown - DeltaSeconds);
	MoveTowardTarget(DeltaSeconds);
	TryFire();
}

void AWarriorKingsInvader::BuildPlaceholderBody()
{
	UStaticMesh* Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));

	auto Paint = [this, Base](UStaticMeshComponent* Component, UStaticMesh* Mesh, const FVector& Scale, const FLinearColor& Color)
	{
		if (Component == nullptr)
		{
			return;
		}
		Component->SetStaticMesh(Mesh);
		Component->SetRelativeScale3D(Scale);
		if (Base != nullptr)
		{
			if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, this))
			{
				Mid->SetVectorParameterValue(TEXT("Color"), Color);
				Component->SetMaterial(0, Mid);
			}
		}
	};

	if (bCannon)
	{
		Paint(BodyMesh, Cube, FVector(1.6f, 0.8f, 0.7f), FLinearColor(0.18f, 0.18f, 0.16f));
		Paint(HeadMesh, Cylinder, FVector(0.35f, 0.35f, 1.4f), FLinearColor(0.25f, 0.25f, 0.22f));
		HeadMesh->SetRelativeRotation(FRotator(0.0f, 0.0f, 90.0f));
		HeadMesh->SetRelativeLocation(FVector(40.0f, 0.0f, 30.0f));
		Paint(WeaponMesh, Cube, FVector(0.4f, 0.4f, 0.4f), FLinearColor(0.12f, 0.12f, 0.1f));
		WeaponMesh->SetRelativeLocation(FVector(-40.0f, 0.0f, -20.0f));
	}
	else
	{
		const FLinearColor Coat = (Wave <= 1) ? FLinearColor(0.45f, 0.12f, 0.1f) : FLinearColor(0.12f, 0.16f, 0.28f);
		Paint(BodyMesh, Cylinder, FVector(0.55f, 0.4f, 1.05f), Coat);
		Paint(HeadMesh, Sphere, FVector(0.38f, 0.38f, 0.38f), FLinearColor(0.72f, 0.62f, 0.5f));
		HeadMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 70.0f));
		Paint(WeaponMesh, Cube, FVector(0.08f, 0.08f, 1.1f), FLinearColor(0.15f, 0.12f, 0.08f));
		WeaponMesh->SetRelativeLocation(FVector(28.0f, 18.0f, 10.0f));
		WeaponMesh->SetRelativeRotation(FRotator(0.0f, 0.0f, 80.0f));
	}
}

void AWarriorKingsInvader::MoveTowardTarget(float DeltaSeconds)
{
	if (bCannon || Target == nullptr)
	{
		return;
	}

	const FVector Current = GetActorLocation();
	FVector ToTarget = Target->GetActorLocation() - Current;
	ToTarget.Z = 0.0f;
	const float Distance = ToTarget.Size();
	if (Distance <= PreferredRange * 0.65f)
	{
		return;
	}

	const FVector Step = ToTarget.GetSafeNormal() * MoveSpeed * DeltaSeconds;
	FVector Next = Current + Step;
	Next.Z = Current.Z;

	FHitResult Hit;
	FCollisionQueryParams Params(SCENE_QUERY_STAT(WarriorKingsInvaderMove), false, this);
	if (GetWorld()->SweepSingleByChannel(Hit, Current, Next, FQuat::Identity, ECC_WorldStatic, FCollisionShape::MakeSphere(40.0f), Params))
	{
		// Slide along the wall toward the gate opening instead of walking through earthworks.
		FVector Slide = FVector(FMath::Sign(ToTarget.X) * MoveSpeed * DeltaSeconds, 0.0f, 0.0f);
		if (FMath::Abs(ToTarget.X) < 80.0f)
		{
			Slide = FVector(0.0f, FMath::Sign(ToTarget.Y) * MoveSpeed * DeltaSeconds, 0.0f);
		}
		Next = Current + Slide;
		Next.Z = Current.Z;
	}

	SetActorLocation(Next);
	SetActorRotation(ToTarget.Rotation());
}

void AWarriorKingsInvader::TryFire()
{
	if (Target == nullptr || FireCooldown > 0.0f || FireIsPaused())
	{
		return;
	}

	const float Distance = FVector::Dist(GetActorLocation(), Target->GetActorLocation());
	const float MaxRange = bCannon ? 5000.0f : 2200.0f;
	if (Distance > MaxRange)
	{
		return;
	}

	FireCooldown = bCannon ? 3.4f : (Wave <= 1 ? 2.3f : 1.05f);

	// Vanish turns aside gun and cannon fire. A soldier who reaches Asoro can still strike.
	if (!bCannon && Distance < 170.0f)
	{
		Target->ReceiveStrikeDamage(Wave <= 1 ? 4.0f : 9.0f);
		return;
	}

	if (Target->IsVanished())
	{
		return;
	}

	if (FMath::FRand() <= HitChance)
	{
		Target->ReceiveStrikeDamage(ShotDamage);
	}
}

bool AWarriorKingsInvader::FireIsPaused() const
{
	if (const UWarriorKingsWorldSubsystem* Slice = GetSlice())
	{
		return Slice->IsEnemyFirePaused();
	}
	return false;
}

UWarriorKingsWorldSubsystem* AWarriorKingsInvader::GetSlice() const
{
	return GetWorld() ? GetWorld()->GetSubsystem<UWarriorKingsWorldSubsystem>() : nullptr;
}
