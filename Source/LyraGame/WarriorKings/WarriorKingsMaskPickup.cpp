// A mask Asoro can pick up during the defence.

#include "WarriorKings/WarriorKingsMaskPickup.h"

#include "Components/SphereComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"
#include "ProceduralMeshComponent.h"
#include "WarriorKings/WarriorKingsIdiaMask.h"
#include "WarriorKings/WarriorKingsObjMesh.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsMaskPickup)

AWarriorKingsMaskPickup::AWarriorKingsMaskPickup()
{
	PrimaryActorTick.bCanEverTick = true;

	TouchSphere = CreateDefaultSubobject<USphereComponent>(TEXT("TouchSphere"));
	TouchSphere->InitSphereRadius(140.0f);
	TouchSphere->SetCollisionProfileName(TEXT("OverlapAllDynamic"));
	SetRootComponent(TouchSphere);

	FaceMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("FaceMesh"));
	FaceMesh->SetupAttachment(TouchSphere);
	FaceMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);

	CrownMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("CrownMesh"));
	CrownMesh->SetupAttachment(FaceMesh);
	CrownMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);

	static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereMesh(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> CylinderMesh(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	if (SphereMesh.Succeeded())
	{
		FaceMesh->SetStaticMesh(SphereMesh.Object);
	}
	if (CylinderMesh.Succeeded())
	{
		CrownMesh->SetStaticMesh(CylinderMesh.Object);
	}

	FaceMesh->SetRelativeScale3D(FVector(0.55f, 0.38f, 0.7f));
	CrownMesh->SetRelativeLocation(FVector(0.0f, 0.0f, 42.0f));
	CrownMesh->SetRelativeScale3D(FVector(0.7f, 0.7f, 0.18f));
}

void AWarriorKingsMaskPickup::Configure(EWarriorKingsMask InMask)
{
	MaskKind = InMask;
	BaseLocation = GetActorLocation();

	const FLinearColor FaceColor = (MaskKind == EWarriorKingsMask::Idia)
		? FLinearColor(0.86f, 0.8f, 0.68f)
		: FLinearColor(0.55f, 0.36f, 0.16f);
	const FLinearColor CrownColor = (MaskKind == EWarriorKingsMask::Idia)
		? FLinearColor(0.75f, 0.18f, 0.12f)
		: FLinearColor(0.72f, 0.45f, 0.16f);

	if (UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
	{
		if (UMaterialInstanceDynamic* FaceMid = UMaterialInstanceDynamic::Create(Base, this))
		{
			FaceMid->SetVectorParameterValue(TEXT("Color"), FaceColor);
			FaceMesh->SetMaterial(0, FaceMid);
		}
		if (UMaterialInstanceDynamic* CrownMid = UMaterialInstanceDynamic::Create(Base, this))
		{
			CrownMid->SetVectorParameterValue(TEXT("Color"), CrownColor);
			CrownMesh->SetMaterial(0, CrownMid);
		}
	}

	if (MaskKind == EWarriorKingsMask::Idia)
	{
		FaceMesh->SetHiddenInGame(true);
		CrownMesh->SetHiddenInGame(true);
		if (IdiaPieces.Num() == 0)
		{
			WarriorKingsIdiaMask::Build(this, TouchSphere, IdiaPieces, 1.35f);
		}
		WarriorKingsIdiaMask::SetVisible(IdiaPieces, true);

		UProceduralMeshComponent* Detailed = nullptr;
		if (WarriorKingsObjMesh::AttachObj(this, TouchSphere, TEXT("IdiaMask.obj"), FLinearColor(0.72f, 0.50f, 0.14f), 140.0f, Detailed) && Detailed != nullptr)
		{
			WarriorKingsIdiaMask::SetVisible(IdiaPieces, false);
		}
	}
}

void AWarriorKingsMaskPickup::Collect()
{
	bAvailable = false;
	SetActorHiddenInGame(true);
	SetActorEnableCollision(false);
	SetActorTickEnabled(false);
}

void AWarriorKingsMaskPickup::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (!bAvailable)
	{
		return;
	}

	BobTime += DeltaSeconds;
	const FVector Bob(0.0f, 0.0f, FMath::Sin(BobTime * 2.0f) * 16.0f);
	SetActorLocation(BaseLocation + Bob);
	AddActorLocalRotation(FRotator(0.0f, 40.0f * DeltaSeconds, 0.0f));
}
