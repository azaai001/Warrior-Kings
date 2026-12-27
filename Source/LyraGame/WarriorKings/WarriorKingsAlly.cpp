// A Benin warrior who fights beside Asoro after the war horn.

#include "WarriorKings/WarriorKingsAlly.h"

#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "WarriorKings/WarriorKingsBlades.h"
#include "WarriorKings/WarriorKingsInvader.h"
#include "WarriorKings/WarriorKingsAnimComponent.h"
#include "WarriorKings/WarriorKingsWarriorMesh.h"
#include "ProceduralMeshComponent.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsAlly)

AWarriorKingsAlly::AWarriorKingsAlly()
{
	PrimaryActorTick.bCanEverTick = true;
	USceneComponent* Root = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	SetRootComponent(Root);
}

void AWarriorKingsAlly::BuildPiece(UStaticMesh* Mesh, const FVector& Location, const FVector& Scale, const FLinearColor& Color)
{
	UStaticMeshComponent* Piece = NewObject<UStaticMeshComponent>(this);
	Piece->SetupAttachment(GetRootComponent());
	Piece->SetStaticMesh(Mesh);
	Piece->SetRelativeLocation(Location);
	Piece->SetRelativeScale3D(Scale);
	Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Piece->RegisterComponent();

	if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
	{
		if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Base, this))
		{
			Mid->SetVectorParameterValue(TEXT("Color"), Color);
			Piece->SetMaterial(0, Mid);
		}
	}
	Pieces.Add(Piece);
}

void AWarriorKingsAlly::BuildArmor()
{
	WarriorAnim = NewObject<UWarriorKingsAnimComponent>(this);
	WarriorAnim->RegisterComponent();
	if (WarriorAnim->LoadWarrior(GetRootComponent(), FVector::ZeroVector))
	{
		LastLocation = GetActorLocation();
		return;
	}
	WarriorAnim->DestroyComponent();
	WarriorAnim = nullptr;

	WarriorMesh = WarriorKingsWarriorMesh::Attach(this, GetRootComponent(), FVector::ZeroVector);
	if (WarriorMesh != nullptr)
	{
		return;
	}

	UStaticMesh* Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	UStaticMesh* Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	if (Cylinder == nullptr || Sphere == nullptr || Cube == nullptr)
	{
		return;
	}

	const FLinearColor DarkMetal(0.08f, 0.07f, 0.07f);
	const FLinearColor Plate(0.16f, 0.13f, 0.11f);
	const FLinearColor Trim(0.62f, 0.52f, 0.34f);

	BuildPiece(Cylinder, FVector(0.0f, 0.0f, 50.0f), FVector(0.55f, 0.42f, 1.0f), DarkMetal);
	BuildPiece(Cube, FVector(6.0f, 0.0f, 78.0f), FVector(0.36f, 0.52f, 0.62f), Plate);
	BuildPiece(Cube, FVector(0.0f, -36.0f, 108.0f), FVector(0.42f, 0.28f, 0.12f), Plate);
	BuildPiece(Cube, FVector(0.0f, 36.0f, 108.0f), FVector(0.42f, 0.28f, 0.12f), Plate);
	BuildPiece(Cube, FVector(14.0f, 0.0f, 42.0f), FVector(0.08f, 0.34f, 0.42f), Plate);
	BuildPiece(Cylinder, FVector(0.0f, -14.0f, 8.0f), FVector(0.16f, 0.16f, 0.40f), DarkMetal);
	BuildPiece(Cylinder, FVector(0.0f, 14.0f, 8.0f), FVector(0.16f, 0.16f, 0.40f), DarkMetal);
	BuildPiece(Sphere, FVector(0.0f, 0.0f, 132.0f), FVector(0.34f, 0.34f, 0.34f), FLinearColor(0.32f, 0.20f, 0.13f));
	BuildPiece(Cube, FVector(16.0f, 0.0f, 96.0f), FVector(0.05f, 0.40f, 0.05f), Trim);

	USceneComponent* BladeRoot = NewObject<USceneComponent>(this);
	BladeRoot->SetupAttachment(GetRootComponent());
	BladeRoot->SetRelativeLocation(FVector(28.0f, 24.0f, 70.0f));
	BladeRoot->SetRelativeRotation(FRotator(0.0f, 0.0f, 15.0f));
	BladeRoot->RegisterComponent();
	WarriorKingsBlades::BuildAda(this, BladeRoot, Pieces);
}

void AWarriorKingsAlly::Rally()
{
	bRallied = true;
}

void AWarriorKingsAlly::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (WarriorAnim != nullptr && WarriorAnim->IsLoaded() && DeltaSeconds > 0.0f)
	{
		const float Speed = FVector::Dist2D(GetActorLocation(), LastLocation) / DeltaSeconds;
		WarriorAnim->SetLocomotion(bRallied ? Speed : 0.0f);
		LastLocation = GetActorLocation();
	}
	if (!bRallied)
	{
		return;
	}

	AttackCooldown = FMath::Max(0.0f, AttackCooldown - DeltaSeconds);
	AWarriorKingsInvader* Target = FindTarget();
	if (Target == nullptr)
	{
		return;
	}

	FVector ToTarget = Target->GetActorLocation() - GetActorLocation();
	ToTarget.Z = 0.0f;
	const float Distance = ToTarget.Size();
	if (Distance > 160.0f)
	{
		const FVector Step = ToTarget.GetSafeNormal() * 340.0f * DeltaSeconds;
		FVector Next = GetActorLocation() + Step;
		Next.Z = GetActorLocation().Z;
		SetActorLocation(Next);
		SetActorRotation(ToTarget.Rotation());
		return;
	}

	if (AttackCooldown <= 0.0f)
	{
		Target->ReceiveBladeHit(18.0f);
		AttackCooldown = 0.85f;
		if (WarriorAnim != nullptr && WarriorAnim->IsLoaded())
		{
			WarriorAnim->PlayAttack();
		}
	}
}

AWarriorKingsInvader* AWarriorKingsAlly::FindTarget() const
{
	TArray<AActor*> Found;
	UGameplayStatics::GetAllActorsOfClass(GetWorld(), AWarriorKingsInvader::StaticClass(), Found);

	AWarriorKingsInvader* Best = nullptr;
	float BestDistance = TNumericLimits<float>::Max();
	for (AActor* Actor : Found)
	{
		AWarriorKingsInvader* Invader = Cast<AWarriorKingsInvader>(Actor);
		if (Invader == nullptr || Invader->IsDefeated())
		{
			continue;
		}
		const float Distance = FVector::Dist(GetActorLocation(), Invader->GetActorLocation());
		if (Distance < BestDistance)
		{
			BestDistance = Distance;
			Best = Invader;
		}
	}
	return Best;
}
